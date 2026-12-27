// Smoke test the actual game loop, menus, and Coffee Run. Uses the same local
// Chromium and Playwright installation as check_controller.mjs.
import assert from 'node:assert/strict';
import { guide, reached } from '../src/indoorMap.js';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { createServer } from 'vite';

const terracePin={name:'Hughes-Trigg Terrace',x:105.8,z:212.43};
const bridgePin={name:'Hughes-Trigg Bridge',x:92,z:202};
const upperCrossing={x:103,y:-6.06,z:202},lowerCrossing={...upperCrossing,y:-10.26};
assert(!reached(upperCrossing,terracePin) && !reached(lowerCrossing,bridgePin));
assert(reached(upperCrossing,bridgePin) && reached({...terracePin,y:-10.26},terracePin));
assert.deepEqual(guide(null,upperCrossing,terracePin).path.slice(2,5),[[92,186.3],[96.94,186.3],[96.94,193.68]]);
assert.deepEqual(guide(null,lowerCrossing,bridgePin).path.slice(-2),[[96.94,186.3],[92,186.3]]);

const lecture = {x:74.5,z:309.93,lower:true};
const lab = {x:57.5,z:317.43,lower:true};
const hall = {x:94.55,y:-15.216,z:313.7};
assert(!reached({x:57.5,y:-15.216,z:309},lab),'Arrival through opposite door');
assert(reached({x:57.5,y:-15.216,z:321},lab),'Arrival inside trading lab');
assert.deepEqual(guide(null,{x:57.5,y:-15.216,z:324},lecture).path,
  [[57.5,324],[57.5,317.42],[57.5,313.7],[74.5,313.7],[74.5,309.93]]);
assert(!reached({...lecture,y:-8},lecture),'Arrival through ceiling');
assert(!reached({...hall,x:74.5},lecture),'Arrival through classroom wall');
assert(reached({...lecture,y:-15.216},lecture),'Arrival at B02');
assert(!reached(hall,{...hall,lower:false}),'Surface arrival while downstairs');
assert.deepEqual(guide(null,hall,lecture).path,[[94.55,313.7],[74.5,313.7],[74.5,309.93]]);
assert.equal(guide(null,hall,{x:0,z:0}).z,330.5);
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const executablePath = [process.env.CHROME, '/usr/bin/chromium', '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => p && existsSync(p));
const server = await createServer({ root: new URL('..', import.meta.url).pathname,
  server: { host: '127.0.0.1', port: 5186, hmr: false, watch: null } });
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ executablePath, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1024, height: 640 } });
  page.setDefaultTimeout(180000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.route(/googleapis|gstatic/, r => r.fulfill({ contentType: 'text/css', body: '' }));
  await page.route(/open-meteo/, r => r.fulfill({ json: { current: { temperature_2m: 74, weather_code: 0 } } }));
  await page.addInitScript(() => {
    localStorage.setItem('smusim.settings', JSON.stringify({ quality: 'low', shadows: false, gameDay: 'off', lights: 'off' }));
  });
  await page.goto(server.resolvedUrls.local[0]);
  await page.waitForFunction(() => window.__smu && !document.getElementById('boot'));
  // The first frame is real. Skip redundant software draws during navigation.
  await page.evaluate(() => { window.__smu.post.render = () => {}; });
  for (const id of ['btnPlay', 'btnCustomDone', 'btnEnter', 'activities', 'btnCoffee']) await page.locator('#' + id).click();
  await page.waitForFunction(() => window.__smu.games.current?.kind === 'coffee');
  assert.equal(await page.locator('#activities').getAttribute('aria-expanded'), 'false');
  const shops = await page.evaluate(() => {
    const {places,world,THREE,npcs}=window.__smu;
    const issues=[];
    const r=world.shops;
    const total=r.shops.length;
    const names=r.shops.filter(s=>s.name);
    for(const s of r.shops) {
      const [x,z,yaw]=s.arrival;
      if (!s.backed && s.name!=='Burger House') issues.push('No shell '+s.name+' '+s.x+' '+s.z);
      if(!s.name)continue;
      const p=places.search(s.name)[0];
      if (p?.name!==s.name||p.entry?.arrival!==s.arrival) issues.push('Map '+s.name);
      const pos=new THREE.Vector3(x,world.groundHeight(x,z),z);
      if (world.collide(pos,.35)) issues.push('Blocked '+s.name+' '+x+' '+z+' to '+pos.toArray());
      if (world.areaAt(x,z)?.name!==s.name) issues.push('Area '+s.name);
      if(Math.sin(yaw)*s.nx+Math.cos(yaw)*s.nz>-.999) issues.push('Facing '+s.name);
      if(!world.solidAt(s.x,s.y0+1,s.z))issues.push('Wall '+s.name);
    }
    const routes=new Set();
    for(const walker of npcs.list.filter(n=>n.mode==='shops')){
      if(routes.has(walker.route))continue;
      routes.add(walker.route);
      const n={...walker,pos:walker.pos.clone()};
      let corners=0;
      for(let i=0;i<4500 && corners<n.route.length;i++){
        const k=n.corner;
        npcs.followCircuit(n,1/30);
        if(k!==n.corner)corners++;
      }
      if(corners<n.route.length)issues.push('Blocked walking from '+n.route[0]+' at '+n.pos.toArray());
    }
    const t=performance.now();
    r.update(new THREE.Vector3(-305,-6,-153));
    const cost=performance.now()-t;
    const visible=r.chunks.filter(b=>b.mesh?.visible);
    const tris=visible.reduce((n,b)=>n+b.mesh.geometry.index.count/3,0);
    r.update(new THREE.Vector3(0,2,0));
    if(r.chunks.some(b=>b.mesh?.visible))issues.push('Shop batches visible at Dallas Hall');
    return {total,names:names.length,issues,cost,blocks:visible.length,tris,routes:routes.size};
  });
  console.log('Storefront survey',shops);
  assert.deepEqual(shops.issues,[]);
  assert.equal(shops.routes,7);
  assert(shops.names>=51 && shops.blocks>0 && shops.tris>0);
  const homes = await page.evaluate(() => {
    const {world,traffic,THREE,wallNight}=window.__smu;
    const r=world.homes, issues=[];
    let maxSteps=0,blocked=0;
    for(const {lots} of r.cells.values())for(const s of lots){
      if(!(s.half>=.86 && s.curb>s.depth+s.run && s.H>2.5))issues.push([s.x,s.z,s.half,s.H]);
      maxSteps=Math.max(maxSteps,s.steps);
      const x=s.x+s.nx*s.depth*.6,z=s.z+s.nz*s.depth*.6;
      if(world.groundHeight(x,z)<s.F-.001)issues.push([x,z,'landing']);
      if(world.collide(new THREE.Vector3(x,s.F,z),.32))blocked++;
    }
    const here=new THREE.Vector3(-530,world.groundHeight(-530,-425),-425);
    if(world.collide(here,.35))issues.push('Rankin start obstructed');
    if(world.areaAt(here.x,here.z)?.name!=='Rankin Avenue')issues.push('Rankin label');
    const t=performance.now();
    r.update(here);
    const cost=performance.now()-t;
    const visible=[...r.active].filter(b=>b.mesh.visible);
    const shader={uniforms:{},vertexShader:'',fragmentShader:''};
    r.material.onBeforeCompile(shader);
    if(shader.uniforms.dark!==wallNight || !Number.isFinite(shader.uniforms.dark.value))
      issues.push('Invalid night lighting on residential glazing');
    const tris=visible.reduce((n,b)=>n+b.mesh.geometry.index.count/3,0);
    for(const b of visible)if(!Number.isFinite(b.mesh.geometry.boundingSphere.radius))issues.push('Invalid block');
    r.update(new THREE.Vector3(0,2,0));
    if(visible.some(b=>b.mesh))issues.push('Rankin retained at Dallas Hall');
    for(let ti=0;ti<4;ti++){
      const pos=new THREE.Vector3();
      traffic.pushPlayer.call({cars:[{x:0,y:0,z:0,yaw:0,wid:1.84,len:4.9,ti}]},{pos});
      if(!(pos.x>1.26))issues.push('Car collision '+ti);
    }
    return {total:r.count,maxSteps,blocked,issues:issues.slice(0,12),cost,blocks:visible.length,tris};
  });
  console.log('Residential survey',homes);
  assert.deepEqual(homes.issues,[]);
  assert.equal(homes.blocked,0);
  assert(homes.total>=2300 && homes.blocks>0 && homes.blocks<40 && homes.tris>0 && homes.tris<90000);
  const stops = await page.evaluate(() => {
    const { games, places, world } = window.__smu;
    for (const name of ['Quad Coffee','Book exchange','Student press','Flower stand']) {
      if (places.list.some(p => p.name === name)) throw Error('Stale market location: ' + name);
    }
    return games.current.stops.map(({name,x,z}) => ({
      name, x, z, searchable: places.search(name)[0]?.name === name,
      blocked: world.solidAt(x, world.groundHeight(x,z) + .5, z)
    }));
  });
  assert.equal(stops.length, 4);
  for (const stop of stops) assert.ok(stop.searchable && !stop.blocked, stop.name);
  await page.keyboard.press('KeyM');
  await page.waitForFunction(() => window.__smu.bigmap.open);
  await page.keyboard.press('KeyM');
  await page.waitForFunction(() => !window.__smu.bigmap.open);
  const results = await page.evaluate(async stops => {
    const { Directions } = await import('/src/directions.js');
    const { player, world, games, input, camera } = window.__smu;
    const guide = new Directions(world), log = [];
    // Steer through the suggested route with real physics at a fixed step.
    // There is no position reset between the quad and the last delivery.
    const dt = 1/30;
    let t = 0;
    input.keys.add('KeyW');
    for (const [i, stop] of stops.entries()) {
      const path = guide.route(player.pos, stop);
      if (!path) throw Error('No route to ' + stop.name);
      for (const [x,z] of [...path,[stop.x,stop.z]]) {
        let steps = 0;
        while (games.current?.index === i && Math.hypot(x-player.pos.x,z-player.pos.z) > .7) {
          if (++steps > 420) throw Error('Stuck on way to ' + stop.name + ' at ' + player.pos.toArray() + ' aiming for ' + [x,z]);
          player.camYaw = Math.atan2(x-player.pos.x,z-player.pos.z);
          player.update(dt,input,camera);
          games.update(dt,t+=dt,input);
          input.endFrame();
        }
        if (games.current?.index !== i) break;
      }
      if (games.current?.index === i) throw Error('Missed ' + stop.name);
      log.push({ stop:stop.name, nodes:path.length, seconds:Math.round(t) });
    }
    input.keys.delete('KeyW');
    return log;
  },stops);
  console.table(results);
  assert.ok(await page.evaluate(() => !window.__smu.games.current && Number(localStorage.getItem('smusim.best.coffee')) > 0));
  await page.keyboard.press('KeyJ');
  await page.waitForFunction(() => window.__smu.games.current?.kind === 'coffee');
  await page.locator('#btnGiveUp').click();
  assert.equal(await page.evaluate(() => window.__smu.games.current), null);
  await page.evaluate(() => {
    const {world,player,input,camera}=window.__smu;
    const lots=[...world.homes.cells.values()].flatMap(block=>block.lots);
    input.keys.add('KeyW');
    for(const [x,z] of [[-600,-438],[-550,-327],[-446,391]]) {
      const distance=s=>Math.hypot(s.x-x,s.z-z);
      const lot=lots.reduce((a,b)=>distance(a)<distance(b)?a:b);
      const {nx,nz,curb}=lot;
      player.teleport(lot.x+nx*(curb-.4),lot.z+nz*(curb-.4),Math.atan2(-nx,-nz));
      for(let j=0;j<400 && distanceToDoor()> .48;j++){
        player.update(1/60,input,camera);
        input.endFrame();
      }
      function distanceToDoor(){return Math.hypot(player.pos.x-lot.x,player.pos.z-lot.z);}
      if(distanceToDoor()>.55 || Math.abs(player.pos.y-lot.F)>.06)
        throw Error('Blocked porch at '+[lot.x,lot.z]+' from '+player.pos.toArray());
    }
    input.keys.delete('KeyW');
  });
  console.log('Rankin, Milton and Granada walk-ups passed.');
  // The limestone crosswalk between the four beds must remain wide enough
  // for the player travelling from the lawn to Dallas Hall.
  await page.evaluate(() => {
    const {bigmap, places, player, input, camera} = window.__smu;
    const lawn = places.search('Dallas Hall Lawn')[0];
    if (lawn?.name !== 'Dallas Hall Lawn') throw Error('Missing Dallas Hall Lawn');
    if (bigmap.onTravel(lawn)) throw Error('Travel to the lawn failed');
    input.keys.add('KeyW');
    for (let i=0;i<330 && player.pos.z>46;i++) {
      player.update(1/60,input,camera);
      input.endFrame();
    }
    input.keys.delete('KeyW');
    if (player.pos.z>46) throw Error('Blocked at Dallas Hall '+player.pos.toArray());
  });
  console.log('Dallas Hall Lawn is searchable and its centre walk is clear.');
  await page.evaluate(() => {
    const {landmarks,world,player,input,camera,gameDay,lights,places,bigmap} = window.__smu;
    for (const name of ['Dallas Hall','Main Quad','Commons Fountain','The Flagpole','The Boulevard']) {
      const place = places.search(name).find(p => p.name === name);
      const arrival = world.findNamed(name)?.arrival;
      if (!arrival || !place || bigmap.onTravel(place)) throw Error('Cannot travel to '+name);
      player.update(1/30,input,camera);
      input.endFrame();
      const {x,y,z} = player.pos;
      if (!Number.isFinite(y) || Math.hypot(x-arrival[0],z-arrival[1])>.1 || world.solidAt(x,y+1,z))
        throw Error('Blocked or mismatched arrival at '+name+' '+[x,y,z]);
    }
    const walk = (x,z,end) => {
      player.teleport(x,z,Math.PI);
      input.keys.add('KeyW');
      for (let i=0; i<1400 && player.pos.z>end; i++) {
        player.update(1/30,input,camera);
        input.endFrame();
      }
      input.keys.delete('KeyW');
      if (player.pos.z>end || Math.abs(player.pos.x-x)>.45)
        throw Error('Obstruction on the Hilltop at '+player.pos.toArray());
    };
    walk(-15,60.5,33.4);
    if (Math.abs(world.findNamed('Dallas Hall').floor-player.pos.y)>.1) throw Error('Not on the portico');
    walk(-16,124,68);
    walk(-25,379,282);
    for (let z=290;z<=470;z++) {
      const x = landmarks.boulevardXAt(z);
      if (!Number.isFinite(x) || x< -28 || x> -21 || Math.abs(landmarks.boulevardXAt(z-1)-x)>.1)
        throw Error('Bishop Boulevard median jumps at '+z);
    }
    for (const active of [true,false,true,false]) {
      lights.setActive(active);
      const fir = lights.treePos;
      if (!fir || world.solidAt(fir.x,fir.y+1,fir.z)!==active) throw Error('Seasonal tree collider');
      gameDay.setActive(active);
      if (!gameDay.tables.length || gameDay.group.visible!==active) throw Error('Tailgate state');
      for (const t of gameDay.tables) {
        const y = world.terrain(t.x,t.z);
        if (world.onPavement(t.x,t.z,1.7) || world.solidAt(t.x,y+.55,t.z)!==active)
          throw Error('Misplaced or lingering table at '+[t.x,t.z]);
      }
    }
  });
  console.log('Dallas Hall steps, open lawns, Bishop median and Game Day teardown passed.');
  // Continuous route from the portico through the door, up the west
  // switchback, around the gallery and back through both ground-floor wings.
  await page.evaluate(() => {
    const {world,player:p,camera,input,bigmap,places}=window.__smu;
    const hall=world.rotunda, floor=world.findNamed('Dallas Hall').floor;
    const x=-14.9, z=21.6;
    function go(u,v,y=0) {
      input.keys.add('KeyW');
      let arrived=false;
      for(let i=0;i<480;i++) {
        const dx=x+u-p.pos.x,dz=z+v-p.pos.z;
        if(Math.hypot(dx,dz)<.12) {arrived=true;break;}
        p.camYaw=Math.atan2(dx,dz);
        p.update(1/30,input,camera);
        input.endFrame();
        if(!Number.isFinite(camera.position.y))throw Error('Invalid camera at '+p.pos.toArray());
      }
      input.keys.delete('KeyW');
      if (!arrived || Math.abs(p.pos.y-floor-y)>.22) throw Error('Dallas Hall route to '+[u,v,y]+' stopped at '+p.pos.toArray());
      p.vel.set(0,0);
    }
    p.teleport(x,39,Math.PI);
    go(0,0);
    if(!hall.inside(p.pos)) throw Error('Outside rotunda');
    // The centre of the first floor is a level ceremonial passage.
    go(0,-16.5); go(0,0);
    go(-7.9,0);go(-7.9,3.8);
    if(hall.area(p.pos)?.name!=='Hyer Seminar Room') throw Error('Missing seminar room');
    go(-7.9,0);
    for(const x of [-11.3,11.3,-21.95,21.95]) {
      go(x,0); go(x,4.15); go(x,-4.15); go(x,0);
    }
    const ascend=(lower,higher)=>{
      const middle=(lower+higher)/2;
      go(-27.6,0,lower);
      go(-27.6,-6.27,middle);go(-30,-6.27,middle);go(-30,0,higher);
      go(-7.8,0,higher);
      go(-7.8,-4,higher);go(-4,-7.8,higher);
      go(4,-7.8,higher);go(7.8,-4,higher);
      go(7.8,0,higher);go(24,0,higher);go(7.8,0,higher);
      go(7.8,4,higher);go(4,7.8,higher);go(-4,7.8,higher);
      go(-7.8,4,higher);go(-7.8,0,higher);
    };
    ascend(0,4.8);
    ascend(4.8,9.1);
    for(const [hi,lo] of [[9.1,4.8],[4.8,0]]){
      go(-30,0,hi);
      go(-30,-6.27,(hi+lo)/2);go(-27.6,-6.27,(hi+lo)/2);go(-27.6,0,lo);
    }
    // Continue down from the portico storey. Visit each lower classroom
    // through its door and pass the study tables on their north side.
    const G=-4.2;
    go(-30,0);go(-30,-6.27,G/2);go(-27.6,-6.27,G/2);go(-27.6,0,G);
    const rooms=(stops)=>{
      for(const [a,b] of stops){
        go(a,0,G);go(a,b,G);go(a,0,G);
      }
    };
    rooms([[-26,4],[-22.2,-4],[-14.75,4],[-13.75,-4]]);
    go(-7.55,0,G);go(-1.74,0,G);go(-1.74,-5.77,G);
    go(0,-7.63,G);go(0,-17.1,G);go(0,-7.63,G);
    go(1.74,-5.77,G);go(1.74,0,G);go(7.55,0,G);
    rooms([[13.75,-4],[15.75,4],[22.95,-4],[27,4]]);
    go(30,0,G);
    const tick=()=>{p.update(1/30,input,camera);input.endFrame();};
    function ride(from,to,id,click=false){
      go(30,-5.97,from);tick();
      if(!hall.lift.controls)throw Error('No elevator controls');
      if(click)document.querySelectorAll('#eastLift button')[id].click();
      else input.pressed.add('Digit'+id);
      let sealed=false,previous=p.pos.y;
      for(let i=0;i<165;i++){
        tick();
        if(hall.lift.sealed)sealed=true;
        if(Math.abs(previous-p.pos.y)>.25 || !hall.inside(p.pos) || !hall.inside(camera.position))
          throw Error('Elevator jump or escaped cabin '+[p.pos.toArray(),camera.position.toArray()]);
        previous=p.pos.y;
      }
      if(!sealed || Math.abs(p.pos.y-floor-to)>.02)throw Error('Missed stop '+id);
      go(30,-4.25,to);
    }
    ride(G,4.8,2,true);
    go(30,0,4.8);
    ride(4.8,9.1,3);
    go(27.73,-4.32,9.1);go(27.73,0,9.1);go(29.09,0,9.38);go(27.73,0,9.1);
    go(22.162,0,9.1);go(22.162,5.98,9.1);go(12.62,5.98,9.1);go(12.62,0,9.1);
    go(27.73,0,9.1);go(27.73,-4.32,9.1);go(30,-4.25,9.1);
    ride(9.1,G,0,true);
    ride(G,0,1);
    go(30,0);go(0,0);go(0,14);
    if(hall.inside(p.pos)) throw Error('Still in Dallas Hall');
    for(const [name,height] of [['Dallas Hall Ground Floor',G],['McCord Auditorium',9.1],['Dallas Hall Gallery',4.8],['Dallas Hall Upper Gallery',9.1],['Dallas Hall Rotunda',0]]) {
      const item=places.search(name)[0];
      if(item?.name!==name || bigmap.onTravel(item) || Math.abs(p.pos.y-floor-height)>.04 ||
          !hall.inside(p.pos) || world.solidAt(p.pos.x,p.pos.y+1,p.pos.z)) throw Error('Bad arrival for '+name);
    }
    if(world.groundHeight(x,z,40)<12 || !world.solidAt(x+5,floor+1,31.65))
      throw Error('Dallas Hall roof or front wall missing');
  });
  console.log('Dallas Hall entrance, staircase, gallery circuit, both wings, study rooms, McCord, four elevator stops, exit and map arrivals passed.');
  await page.evaluate(() => {
    const {world,player:p,camera,input,bigmap,places}=window.__smu;
    const hall=world.science, x=94.8, z=-74.3, floor=2.55;
    function go(u,v,y=0) {
      input.keys.add('KeyW');
      let arrived=false;
      for(let i=0;i<480;i++) {
        const dx=x+u-p.pos.x,dz=z+v-p.pos.z;
        if(Math.hypot(dx,dz)<.12) {arrived=true;break;}
        p.camYaw=Math.atan2(dx,dz);
        p.update(1/30,input,camera);
        input.endFrame();
        if(!Number.isFinite(camera.position.y))throw Error('Invalid camera at '+p.pos.toArray());
      }
      input.keys.delete('KeyW');
      if (!arrived || Math.abs(p.pos.y-floor-y)>.22) throw Error('Science route to '+[u,v,y]+' stopped at '+p.pos.toArray());
      p.vel.set(0,0);
    }
    p.teleport(x-9,z+3,Math.PI/2);
    go(0,3,-1.16);go(0,-4);go(0,-9.54);
    if(!hall.inside(p.pos)) throw Error('Missed science lobby');
    go(-3.32,-9.54);go(-3.32,-18,3.06);go(3.32,-18,3.06);go(3.32,-9.54);
    go(18.83,-9.54);go(18.83,-4.18,.64);go(8.38,-4.18);
    go(18.83,-4.18,.64);go(18.83,-9.54);
    go(23.39,-9.54);go(23.39,-4.18);go(35,-4.18);go(23.39,-4.18);go(23.39,-9.54);
    go(38.74,-9.54);go(38.74,-14.22,-1.26);go(42.68,-14.22,-2.52);
    go(38.74,-14.22,-1.26);go(38.74,-9.54);go(0,-9.54);go(0,3,-1.16);
    if(hall.inside(p.pos))throw Error('Still in Science');
    for(const [name,y] of [['Fondren Science Lobby',0],['Fondren Science 152',0],['Fondren Science 153',.64]]){
      const item=places.search(name)[0];
      if(item?.name!==name || bigmap.onTravel(item) || Math.abs(p.pos.y-floor-y)>.04 ||
        !hall.inside(p.pos) || world.solidAt(p.pos.x,p.pos.y+1,p.pos.z))throw Error('Bad arrival for '+name);
    }
  });
  console.log('Fondren Science entrance, lobby stairs, classrooms, east stair, exit and map arrivals passed.');
  await page.evaluate(() => {
    const {world,player:p,camera,input}=window.__smu;
    function go(u,v,y=world.groundHeight(u,v)) {
      input.keys.add('KeyW');
      let arrived=false;
      for(let i=0;i<480;i++) {
        const dx=u-p.pos.x,dz=v-p.pos.z;
        if(Math.hypot(dx,dz)<.12) {arrived=true;break;}
        p.camYaw=Math.atan2(dx,dz);
        p.update(1/30,input,camera);
        input.endFrame();
        if(!Number.isFinite(camera.position.y))throw Error('Invalid camera at '+p.pos.toArray());
      }
      input.keys.delete('KeyW');
      if (!arrived || Math.abs(p.pos.y-y)>.22) throw Error('East walk to '+[u,v,y]+' stopped at '+p.pos.toArray());
      p.vel.set(0,0);
    }
    const deck=-6.06,patio=deck-4.2;
    if(!world.solidAt(95.52,patio+1,202) || world.solidAt(95.52,deck+1,202))
      throw Error('The western bridge abutment must be solid only below the walk');
    p.teleport(92,212.25,-Math.PI/2);
    go(85.42,212.25,deck+1.87);go(92,212.25,deck);
    go(92,217.83);go(85.61,217.83,deck-1.87);go(92,217.83);
    go(92,202);go(114.84,202,deck);go(92,202);
    go(92,186.28);go(96.94,186.28);go(96.94,193.64,deck-2.1);
    go(99.55,193.64,deck-2.1);go(99.55,201.91,patio);
    go(105.76,201.91,patio);
    if(camera.position.y>deck-.45)throw Error('Camera jumped above bridge');
    go(105.76,212.43,patio);
    go(105.76,201.91,patio);go(99.55,201.91,patio);
    go(99.55,193.64,deck-2.1);go(96.94,193.64,deck-2.1);
    go(96.94,186.28);go(92,186.28);go(91.3,237.5);
    go(96.1,237.6);go(95.7,259.5);go(100.5,259.5);go(100.3,274.7);
    go(95.4,277.9);go(92.9,283.7);go(92.2,289.3);go(94.5,298.9);
    go(89.5,302.32);go(89.5,310.13,-10.3);go(89.5,302.32);
    const {bigmap,places}=window.__smu;
    for(const [name,y] of [['Clements Hall',deck],['Hughes-Trigg Bridge',deck],['Hughes-Trigg Terrace',patio],['Shaddock Hall',null]]){
      const place=places.search(name).find(item=>item.name===name);
      if(!place?.entry.arrival || bigmap.onTravel(place))throw Error('Missing map arrival at '+name);
      const [x,z]=place.entry.arrival;
      if(Math.hypot(p.pos.x-x,p.pos.z-z)>.2 || y!=null && Math.abs(p.pos.y-y)>.2)throw Error('Wrong arrival level at '+name);
    }
  });
  console.log('Clements entries, Hughes-Trigg bridge, terrace underpass and Cox north walk passed.');
  // Aim straight through the porticoes. The roof outlines include the
  // porches, but collision should stop at the masonry or the entrance door.
  await page.evaluate(() => {
    const {bigmap, places, player, input, camera} = window.__smu;
    for (const [name,x,z] of [
      ['Caruth Hall',156.9,288.9],
      ['Harold Clark Simmons Hall',222.5,91.35],
      ['Annette Caldwell Simmons Hall',244.35,53.3],
      ['Hillcrest Foundation Amphitheater',174.5,307.2]
    ]) {
      const place = places.search(name).find(p=>p.name===name);
      if (!place?.entry.arrival || bigmap.onTravel(place)) throw Error('Missing approach at '+name);
      const remaining = () => Math.hypot(player.pos.x-x,player.pos.z-z);
      input.keys.add('KeyW');
      for (let i=0;i<900 && remaining()>1;i++) {
        player.update(1/60,input,camera);
        input.endFrame();
      }
      input.keys.delete('KeyW');
      if (!(remaining()<=1)) throw Error('Blocked at '+name+' '+player.pos.toArray());
    }
  });
  console.log('Caruth, Hillcrest and both Simmons entrances are reachable from the map.');
  await page.evaluate(()=>{
    const {world,player:p,camera,input,places,bigmap}=window.__smu;
    const rooms=world.eastRooms;
    const go=(x,z,y)=>{
      input.keys.add('KeyW');
      for(let f=0;f<500;f++){
        if(Math.hypot(x-p.pos.x,z-p.pos.z)<.13)break;
        p.camYaw=Math.atan2(x-p.pos.x,z-p.pos.z);
        p.update(1/30,input,camera);
        input.endFrame();
        if(!Number.isFinite(camera.position.y))throw Error('Invalid camera at '+p.pos.toArray());
      }
      input.keys.delete('KeyW');
      const h=rooms.active;
      if(Math.hypot(x-p.pos.x,z-p.pos.z)>.17 || (y!=null && Math.abs(y-p.pos.y)>.19))
        throw Error('Route to '+[x,z,y]+' blocked at '+p.pos.toArray()+' local '+h?.local(p.pos.x,p.pos.z)+' level '+rooms.level+' flight '+rooms.flight);
      p.vel.set(0,0);
    };
    for(const n of ['Blanton Lobby','Blanton Overlook','Blanton 110','Blanton Ground Hall','Blanton Advising','Caruth Lobby','Deason Innovation Gym','Vester Hughes Auditorium','Caruth Heritage Lounge','Caruth Computer Science','Caruth Operations Research']){
      const dest=places.search(n).find(a=>a.name===n);
      if(!dest||bigmap.onTravel(dest)||!rooms.active)throw Error('Missing '+n);
      const prev=p.pos.clone();
      p.update(1/30,input,camera);
      if(p.pos.distanceTo(prev)>.01)throw Error('Blocked arrival '+n+' '+p.pos.distanceTo(prev));
    }
    for(const b of [true,false]){
      const yaw=b?-Math.PI/2:Math.atan2(14.5,15.05);
      if(b)p.teleport(244.45,375.4,yaw);
      else p.teleport(...world.findNamed('Caruth Hall').arrival);
      go(...(b?[219,375.4]:[159.17,291.26]));
      const h=rooms.active;
      if(!h||h.blanton!==b)throw Error('Entry blocked');
      const walk=(u,v,l)=>go(...h.at(u,v),h.levels[l]);
      walk(0,6,1);
      walk(-5.65,6.72,1);
      for(let i=1;i<3;i++){
        walk(-5.65,-6,i+1);
        walk(-3.43,-6,i+1);
        walk(-3.43,6.72,i+1);
        walk(-5.65,6.72,i+1);
      }
      walk(-3.43,6.72,3);walk(-3.43,-6,3);walk(-5.65,-6,3);
      for(let i=2;i>=0;i--){
        walk(-5.65,6.72,i);
        walk(-3.43,6.72,i);
        walk(-3.43,-6,i);
        if(i)walk(-5.65,-6,i);
      }
      if(b){
        walk(0,-7.24,0);walk(0,-22.3);
        if(rooms.active)throw Error('West exit failed');
        walk(0,-6.1,0);
        if(!rooms.active)throw Error('West entry failed');
        for(const s of [-1,1]){
          walk(s*8,-6.1,0);walk(s*8,0,0);walk(s*34,0);
          if(rooms.active)throw Error('End exit failed');
          walk(s*8,0,0);
          if(!rooms.active)throw Error('End entry failed');
          walk(s*8,-6.1,0);walk(0,-6.1,0);
        }
      }else{
        walk(-1.195,-8,0);
        walk(-1.195,-13.6,0);
        if(rooms.active)throw Error('Lower exit failed');
        walk(-1.195,-7.1,0);
        if(!rooms.active)throw Error('Arcade entry failed');
      }
      walk(-5.65,-6,0);walk(-3.43,-6,0);walk(-3.43,6.72,0);walk(-5.65,6.72,0);walk(-5.65,-6,1);
      if(!b){
        walk(0,-6,1);walk(0,-13,1);
        if(rooms.active)throw Error('Terrace exit failed');
        walk(0,-6,1);walk(-3.43,-6,1);
      }else{
        walk(-3.43,-6,1);walk(-3.43,0,1);walk(0,0,1);walk(12,0,1);
        for(const x of [14.05,21.35,28.65]){
          walk(x,0,1);walk(x,-5,1);walk(x,0,1);
        }
        walk(0,0,1);walk(-3.43,0,1);
      }
      walk(-3.43,6.72,1);walk(0,6,1);
      walk(0,h.depth+2.7,1);
      if(rooms.active)throw Error('Front exit failed');

      // In addition to the walked routes, flood each floor at 12.5 cm.
      // Expand obstacles by the player's radius. A route to the boundary
      // indicates an unsealed wall, even when the visible seam is small.
      if(h.cache.size!==4)throw Error('A floor was skipped');
      for(const [level,f] of h.cache){
        const name=h.name+' level '+level;
        const step=.125,W=640,H=416;
        const solid=new Uint8Array(W*H),reached=new Uint8Array(W*H);
        const xy=(x,z)=>Math.round((x+40)/step)+W*Math.round((z+26)/step);
        for(const w of f.walls){
          const bound=w.bound+.55;
          for(let i=Math.max(0,Math.floor((w.x-bound+40)/step));i<Math.min(W,(w.x+bound+40)/step);i++)
          for(let j=Math.max(0,Math.floor((w.z-bound+26)/step));j<Math.min(H,(w.z+bound+26)/step);j++){
            const x=i*step-40-w.x,z=j*step-26-w.z;
            if(Math.abs(x*w.c-z*w.s)<w.w+.35&&Math.abs(z*w.c+x*w.s)<w.d+.35)solid[j*W+i]=1;
          }
        }
        const start=xy(-5.65,6.27),queue=[start],zones=new Set();reached[start]=1;
        if(solid[start])throw Error('Start solid');
        for(let j=0;j<queue.length;j++){
          const at=queue[j],x=(at%W)*step-40,z=Math.floor(at/W)*step-26;
          if(at<W||at>=W*(H-1)||at%W===0||at%W===W-1)throw Error('Wall leak!');
          for(const test of f.zones)if(test(x,z))zones.add(test);
          for(const n of [at-1,at+1,at-W,at+W])if(!solid[n]&&!reached[n]){queue.push(n);reached[n]=1}
        }
        if(zones.size!==f.zones.length)throw Error(name+' inaccessible '+(f.zones.length-zones.size));
        if(!reached[xy(-5.65,-6.25)])throw Error(name+' return landing unreachable');
        if(f.zones.length-1!==(b?(level===1?10:8):(level===0?2:8)))throw Error('Missing rooms on '+name);
      }
    }
  });
  console.log('Blanton and Caruth arrivals, stairs, rooms and exits passed.');
  await page.evaluate(() => {
    const {world,player:p,camera,input,places,bigmap,sky}=window.__smu;
    for(const name of ['Fincher East Terrace','Centennial Pavilion','Collins Terrace','James M. Collins Executive Education Center',
      'Laura Lee Blanton Building','Blanton Fountain','Engineering Garden','Hillcrest Foundation Amphitheater']){
      const place=places.search(name).find(a=>a.name===name);
      if(!place?.entry.arrival || bigmap.onTravel(place))throw Error('Missing arrival at '+name);
      if(world.solidAt(p.pos.x,p.pos.y+1,p.pos.z))throw Error('Obstructed arrival at '+name);
    }
    const go=(x,z,y)=>{
      input.keys.add('KeyW');
      for(let f=0;f<600;f++){
        if(Math.hypot(x-p.pos.x,z-p.pos.z)<.12)break;
        p.camYaw=Math.atan2(x-p.pos.x,z-p.pos.z);
        p.update(1/30,input,camera);
        world.updateEntries(p.pos,camera.position,1/30,sky);
        input.endFrame();
        if(!Number.isFinite(camera.position.y))throw Error('Invalid camera at '+p.pos.toArray());
      }
      input.keys.delete('KeyW');
      if(Math.hypot(x-p.pos.x,z-p.pos.z)>.15 || (y!=null && Math.abs(y-p.pos.y)>.19))
        throw Error('East campus walk to '+[x,z,y]+' blocked at '+p.pos.toArray());
      p.vel.set(0,0);
    };
    // The angled deck meets two perpendicular parapets. Test all six
    // openings at head height so the ends cannot disappear into a wall.
    const angle=Math.atan2(10.3,10.8);
    for(let i=-3;i<3;i++){
      const u=(i+.5)*2.39;
      for(const d of [1.67,2.83,4.19]){
        const x=171.4+u*Math.cos(angle)+d*Math.sin(angle),z=303.95-u*Math.sin(angle)+d*Math.cos(angle);
        if(world.solidAt(x,-9.5,z) || Math.abs(world.groundHeight(x,z,-11)-(-11.02))>.03 ||
          Math.abs(world.groundHeight(x,z,-6.7)-(-6.736))>.03)throw Error('Blocked Caruth arch '+(i+4)+' at '+[x,z]);
      }
    }
    // From the portico to the fountain, then north around Blanton.
    p.teleport(244.45,375.4,-Math.PI/2);
    go(223.62,375.4,-3.84); go(245.52,375.4,-7.08);
    go(240.48,374); go(240.48,362.52); go(234.14,362.3);
    go(224.1,340.55); go(218.5,329.4); go(215.98,329.51);
    go(212.28,327.56); go(211.09,324.6); go(202.27,324.6);
    go(201.63,314.32); go(200.36,302.4); go(196.64,301.18);
    go(182,301.13,-6.74); go(178.75,301.57); go(172.61,305.38,-6.74);
    go(168.22,310.23); go(167.65,324.8,-6.74); go(167.65,330.78);
    go(171.1,330.78); go(171.1,329.22); go(171.1,316.7,-11.02);
    go(176.45,309.61,-11.02); go(175.3,306.31,-11.02);
    go(176,309.36); go(185.51,304.06); go(194.24,304.01,-7.91);

    p.teleport(141.65,272.99,0);
    go(138.77,269.97);go(132.1,273.1);go(124.91,274.9);go(124.5,290.7);go(123.58,335);
    go(111.22,335,-8.196);go(107,335,-8.196);go(94.55,335);
    go(94.55,337.35);go(89.98,337.35);go(89.98,364.65);go(94.55,364.65);
    go(94.55,367);go(107,367);go(111.22,367,-8.196);go(122.96,367);
    go(122.8,376.1);go(137.8,376.1);go(145.25,376.65);go(156.5,376.6);
    go(156.5,416.47);go(156.5,428);go(156.5,431.16,-8.69);go(156.5,436.4,-8.69);
    go(153.28,436);go(156.5,436);go(156.5,416.47);
    for(const sign of [-1,1]){
      p.teleport(111.22,351+sign*35,sign>0?Math.PI:0);
      go(111.22,351+sign*16,-8.196);go(111.22,351+sign*35);
    }
  });
  console.log('Blanton steps, fountain, garden, Caruth upper walk, amphitheater and arcade passed.');
  console.log('Caruth to Fincher, both Cox entries and ramps, Centennial Pavilion and Collins vestibule passed.');
  // Fast travel should put you on the approach, facing the rec center.
  // Walk the steps and pass between the piers before heading to the pool.
  await page.keyboard.press('KeyM');
  await page.waitForFunction(() => window.__smu.bigmap.open);
  await page.evaluate(() => {
    const {bigmap, places} = window.__smu;
    bigmap.select(places.search('Dedman Center')[0], true);
  });
  await page.locator('#bmTravel').click();
  await page.waitForFunction(() => !window.__smu.bigmap.open);
  await page.waitForFunction(() => document.getElementById('areaName').textContent.includes('Dedman Center'));
  const arrival = await page.evaluate(() => {
    const { player, input, camera, world } = window.__smu;
    const p = player.pos, start = p.clone();
    player.placeCamera(camera, 1);
    const dx=camera.position.x-p.x, dz=camera.position.z-p.z;
    for (const [x,z] of window.__smu.landmarks.lampSpots) {
      const f=((x-p.x)*dx+(z-p.z)*dz)/(dx*dx+dz*dz);
      if (f>0 && f<1 && Math.hypot(x-p.x-f*dx,z-p.z-f*dz)<.46)
        throw Error('Lamp obscures the player at the travel point');
    }
    const walk = (x,z) => {
      for (let i=0; i<420; i++) {
        if (Math.hypot(x-p.x,z-p.z)<.33) return;
        player.camYaw = Math.atan2(x-p.x,z-p.z);
        player.update(1/60,input,camera);
        input.endFrame();
      }
      throw Error('Blocked approaching '+[x,z]+' from '+p.toArray());
    };
    input.keys.add('KeyW');
    walk(329.6,708.75);
    walk(326.56,704.44);
    walk(330.2,700.8);
    const gain = p.y - start.y;
    walk(326.56,704.44);
    walk(319.6,696.4);
    walk(319.9,680);
    walk(318.1,677.6);
    if (!world.areaAt(p.x,p.z).name.includes('Dedman Center')) throw Error('Lost the place label by the pool');
    input.keys.delete('KeyW');
    return { gain, x:start.x,z:start.z, pool:world.solidAt(315,p.y+.24,668) };
  });
  assert.ok(arrival.x>321 && arrival.x<323 && arrival.z>715 && arrival.z<718);
  assert.ok(arrival.gain>.8 && arrival.gain<1.5 && arrival.pool);
  console.log('Dedman Center arrival, stairs, portico and pool walk passed.');
  const lanes = await page.evaluate(() => {
    const {world} = window.__smu;
    return [10.78,13.3].map(radius => {
      let first, last, maxStep = 0;
      const clear = (x,z) => {
        const y = world.groundHeight(x,z);
        if (world.collide({x,y,z},.35)) throw Error('Blocked ramp at '+[x,z]);
        first ??= y;
        maxStep = Math.max(maxStep, Math.abs(y-(last ?? y)));
        last = y;
      };
      for (let i=0; i<=150; ++i) {
        const a = .53 + 1.66*i/150 - Math.PI/4;
        clear(333 + radius*Math.sin(a), 698 + radius*Math.cos(a));
      }
      for (let r=radius; r<=15.7; r+=.1) {
        const a = 2.19 - Math.PI/4;
        clear(333 + r*Math.sin(a), 698 + r*Math.cos(a));
      }
      return {maxStep, drop: first-last};
    });
  });
  for (const lane of lanes) assert.ok(lane.maxStep<.25 && lane.drop>.3, JSON.stringify(lane));
  console.log('Both lanes of the curved ramp connect to the east walk.');
  // Run the three circulation routes against the complete scene, including
  // the campus-wide lamps, trees and furniture added after the forecourt.
  const circuits = await page.evaluate(async () => {
    const { npcs, world } = window.__smu;
    const { recCircuits, front } = await import('/src/forecourt.js');
    // On the slope toward the stadium, a wide strip of concrete once
    // cut through the brick walk. Check the top surface at the junction.
    const {THREE}=window.__smu;
    const brick=world.dedman.promenade;
    if (!brick) throw Error('Missing brick promenade');
    const ray=new THREE.Raycaster();
    for (const [x,z] of [[287,706.68],[287.84,707.7],[288.63,708.77],[289.35,709.9]]) {
      ray.set(new THREE.Vector3(x,0,z),new THREE.Vector3(0,-1,0));
      const hit=ray.intersectObject(brick,false)[0];
      if (!hit || world.groundHeight(x,z)-hit.point.y>.003) throw Error('Covered pavers at '+[x,z]);
    }
    if (!npcs.list.some(n=>n.mode==='rec')) throw Error('Empty rec center');
    for (let u=-29;u<-22;u+=.25) {
      const [x,z]=front(u,26);
      if (world.collide({x,z,y:world.groundHeight(x,z)},.35)) throw Error('Blocked bike aisle at '+[x,z]);
    }
    const {coxWalk,terraceWalk,crowWalk}=await import('/src/cox.js');
    if (!npcs.list.some(n=>n.mode==='cox')) throw Error('No students walking around the business quad');
    return [...recCircuits(),coxWalk,terraceWalk,crowWalk].map(route=>{
      const [x,z]=route[0];
      const n={pos:{x,z,y:world.groundHeight(x,z)},speed:1.35,corner:1,route,yaw:0};
      let passed=0;
      for(let i=0;i<4400 && passed<route.length;i++) {
        const before=n.corner, y=n.pos.y;
        npcs.followCircuit(n,1/30);
        if (n.corner!==before) passed++;
        if (Math.abs(n.pos.y-y)>.26 || n.curSpeed>1.9)
          throw Error('Discontinuity at '+[n.pos.x,n.pos.z]);
      }
      if (passed!==route.length) throw Error('Student stuck at '+[n.pos.x,n.pos.z]+' approaching '+route[n.corner]);
      return passed;
    });
  });
  assert.equal(circuits.length,6);
  console.log('Bike aisle and all six pedestrian circuits passed.');
  // Travel by the school's name and then walk through its three distinct
  // entrances. Use player steering so the camera and step-up code run too.
  await page.keyboard.press('KeyM');
  await page.waitForFunction(()=>window.__smu.bigmap.open);
  await page.evaluate(() => {
    const {bigmap,places}=window.__smu;
    const quad=places.search('Cox')[0];
    if (!quad?.name.includes('Miller Business Quadrangle') ||
        places.search('Edwin L Cox School of Business')[0]!==quad)
      throw Error('Cox search returned '+quad?.name);
    bigmap.select(quad,true);
  });
  await page.locator('#bmTravel').click();
  await page.waitForFunction(()=>!window.__smu.bigmap.open);
  await page.waitForFunction(()=>document.getElementById('areaName').textContent.includes('Miller Business'));
  assert.equal(await page.textContent('#placeCard .pcName'), 'Cox Business Quad');
  assert.match(await page.textContent('#areaTitle .atName'), /Miller Business/);
  await page.evaluate(()=>{
    const {world,player,input,camera}=window.__smu;
    const p=player.pos;
    if (Math.hypot(p.x-5,p.z-351)>.5 || !world.areaAt(p.x,p.z).name.includes('Miller Business'))
      throw Error('Wrong Cox entry');
    input.keys.add('KeyW');
    function walk(x,z) {
      z+=351;
      for (let i=0;i<2100;i++) {
        if (Math.hypot(p.x-x,p.z-z)<.28) return;
        const h=p.y;
        player.camYaw=Math.atan2(x-p.x,z-p.z);
        player.update(1/60,input,camera);
        input.endFrame();
        if (Math.abs(p.y-h)>.28) throw Error('Bad step at '+p.toArray());
      }
      throw Error('Blocked walking to '+[x,z]+' from '+p.toArray());
    }
    walk(9,8);walk(17.3,8);walk(17.3,0);walk(81,0);
    for (const s of [-1,1]) {
      player.teleport(5,351+15*s,Math.PI/2);
      walk(21,14*s); walk(23,17.8*s); walk(45,17.8*s); walk(46,11*s);
      walk(60.5,11*s); walk(60.5,17.8*s); walk(60.5,11*s); walk(74,11*s); walk(74,0);
      player.teleport(9,351+17.8*s,Math.PI/2);
      walk(13,17.8*s); walk(23,17.8*s); walk(27,17.8*s); walk(12,17.8*s);
      if (!world.solidAt(19.7,-7.95,351+s*15.66)) throw Error('Missing stair rail');
    }
    input.keys.delete('KeyW');
    if(!world.solidAt(14.7,-8.3,351)||world.solidAt(84,-7,351)||!world.solidAt(83,-7,353))
      throw Error('Bad Cox sign, glass or doorway collision');
  });
  console.log('Cox search, front steps, porticoes, both arcades, side stairs and ramps passed.');
  await page.keyboard.press('KeyM');
  await page.locator('#bmSearch').fill('Miller courtyard');
  assert.equal(await page.locator('#bmResults b').first().innerText(), 'Katy and Kyle Miller Courtyard');
  await page.keyboard.press('Enter');
  await page.locator('#bmTravel').click();
  await page.waitForFunction(()=>document.getElementById('areaName').textContent.includes('Kyle Miller'));
  await page.evaluate(async()=>{
    const {world,player,input,camera,places}=window.__smu;
    const {oval}=await import('/src/millerGarden.js');
    const p=player.pos;
    if(Math.hypot(p.x-34,p.z-358.3)>.4 || places.search('Cox')[0].entry.arrival[0]!==5)
      throw Error('Courtyard and Boulevard travel points must stay separate');
    if(Math.abs(world.groundHeight(oval.x,oval.z)-oval.y)>.001 ||
      !world.solidAt(38,-8,354) || world.solidAt(38,-8,351)) throw Error('Bad court elevations or planter collisions');
    input.keys.add('KeyW');
    for(const [x,z] of [[41,7.3],[47,10.8],[56,10.8],[60.5,11.8],[60.5,17.85]]) {
      for(let i=0; i<500 && Math.hypot(x-p.x,z+351-p.z)>.25; i++){
        player.camYaw=Math.atan2(x-p.x,z+351-p.z);
        player.update(1/60,input,camera);
        input.endFrame();
      }
      if(Math.hypot(x-p.x,z+351-p.z)>.25) throw Error('Blocked on walk to Crow at '+p.toArray());
    }
    input.keys.delete('KeyW');
  });
  console.log('Miller Courtyard travel, planter gaps, raised lawn and walk to Crow passed.');
  await page.keyboard.press('KeyM');
  await page.locator('#bmSearch').fill('Cox Family Commons');
  assert.equal(await page.locator('#bmResults b').first().innerText(),'Justin B. Cox Family Commons');
  await page.keyboard.press('Enter');
  await page.locator('#bmTravel').click();
  await page.waitForFunction(()=>document.getElementById('areaName').textContent.includes('Cox Family Commons'));
  await page.evaluate(()=>{
    const {world,player:p,input,camera,places,npcs,sky}=window.__smu;
    if (Math.abs(p.pos.x-89.8)>.3||places.search('Cox')[0].entry.arrival[0]!==5) throw Error('Incorrect Cox travel point');
    if (!npcs.list.some(n=>n.pose==='study')) throw Error('Empty study hall');
    const commons=world.cox.commons;
    input.keys.add('KeyW');
    function walk(x,z,y) {
      z+=351;
      for(let i=0;i<650;i++){
        const a=p.pos;
        if(Math.hypot(x-a.x,z-a.z)<.18) {
          if (Math.abs(a.y+8.23-y)>.19) throw Error('Wrong storey at '+[x,z,a.y]);
          return;
        }
        const h=a.y;
        p.camYaw=Math.atan2(x-a.x,z-a.z);
        p.update(1/60,input,camera);
        commons.update(a,camera.position,1/60,sky);
        input.endFrame();
        if(Math.abs(h-a.y)>.28) throw Error('High step at '+a.toArray());
        if(!Number.isFinite(camera.position.y))throw Error('Invalid follow camera');
      }
      throw Error('Blocked at '+p.pos.toArray()+' towards '+[x,z]);
    }
    walk(78,0,0);
    p.camPitch=.125;
    const last=camera.position.clone();
    const {head}=p.model.userData;
    const at=last.clone();
    let previousHeadY;
    for(let i=0;i<500 && p.pos.x<106.74;i++) {
      p.camYaw=Math.PI/2;
      p.update(1/60,input,camera);
      commons.update(p.pos,camera.position,1/60,sky);
      input.endFrame();
      // Skip the deliberate turnaround immediately after leaving the hall.
      if(i>12 && (last.distanceTo(camera.position)>.26 || commons.blocksCamera(camera.position)))
        throw Error('Camera jump or obstruction at '+p.pos.toArray());
      const y=head.getWorldPosition(at).y;
      // Collision climbs one tread at a time. The visible rig should not
      // translate by the entire riser height on the same simulation tick.
      if(p.pos.x>95.4 && p.pos.x<105.6 && Math.abs(y-previousHeadY)>.133)
        throw Error('Stair movement popped at '+p.pos.toArray());
      previousHeadY=y;
      last.copy(camera.position);
    }
    if (p.pos.x<106.74||Math.abs(p.pos.y+3.83)>.04) throw Error('Cannot reach upper landing');
    walk(106.92,16,4.4); walk(94.5,16,4.4); walk(106.92,16,4.4);
    walk(106.92,-16,4.4); walk(94.5,-16,4.4); walk(106.92,-16,4.4);
    // Walk through the overlook doors and across the full length of
    // the event hall, then pass between reception and the board table.
    walk(106.92,18.71,4.4);walk(104.66,18.71,4.4);walk(104.66,22.21,4.4);
    walk(102.79,22.21,4.4);walk(102.79,32.39,4.4);walk(102.79,22.21,4.4);
    walk(104.66,22.21,4.4);walk(104.66,18.71,4.4);walk(106.92,18.71,4.4);
    walk(106.92,-18.71,4.4);walk(104.66,-18.71,4.4);walk(104.66,-22.51,4.4);
    walk(105.85,-22.51,4.4);walk(105.85,-29.5,4.4);walk(105.85,-22.51,4.4);
    walk(93.82,-22.51,4.4);walk(104.66,-22.51,4.4);walk(104.66,-18.71,4.4);
    walk(106.92,-18.71,4.4);walk(106.92,0,4.4); walk(89.98,0,0);
    // Both short lateral flights must reach the same landing as the
    // centre steps and allow a full traverse through the drum.
    walk(99.1,0,.65);
    walk(99.1,5.32,0); walk(99.1,0,.65); walk(99.1,-5.32,0);
    walk(99.1,0,.65); walk(89.98,0,0);
    walk(89.98,13.65,0); walk(94.5,13.65,0); walk(94.5,17.32,0);
    walk(94.5,13.65,0); walk(89.98,13.65,0); walk(89.98,0,0); walk(78,0,0);
    input.keys.delete('KeyW');
    for(const student of npcs.list.filter(n=>n.commons&&n.route)){
      const n={...student,pos:student.pos.clone()};
      let corners=0;
      for(let i=0;i<2600 && corners<n.route.length;i++){
        const k=n.corner;
        npcs.followCircuit(n,1/30);
        if(k!==n.corner) corners++;
      }
      if(corners<n.route.length)throw Error('Blocked commons student at '+n.pos.toArray());
    }
  });
  console.log('Cox Commons entry, both balconies, stairs, bistro and return to the courtyard passed.');
  // Enter the teaching wing on foot. Exercise every centre aisle, both
  // sides of the lecterns, the return through a side aisle and both flights.
  const peak=await page.evaluate(()=>{
    const {world,player:p,input,camera,sky,places}=window.__smu;
    p.teleport(94.55,337.25,Math.PI);
    p.camPitch=.125;
    input.keys.add('KeyW');
    let peak=0,at=0;
    function walk(x,z){
      const prev=camera.position.clone();
      for(let i=0;i<750;i++){
        const a=p.pos;
        if(Math.hypot(x-a.x,z-a.z)<.113)return;
        p.camYaw=Math.atan2(x-a.x,z-a.z);
        const h=a.y;
        p.update(1/60,input,camera);input.endFrame();
        world.cox.commons.update(a,camera.position,1/60,sky);
        const upper=a.z>=330.45;
        if(!upper&&!world.lower.contains(a.x,a.y,a.z))throw Error('Fell out of lower floor '+a.toArray());
        if(Math.abs(a.y-h)>.29)throw Error('Bad stair elevation '+a.toArray());
        if(i>24 && a.z>=317 && a.z<=333){
          if(prev.distanceTo(camera.position)>peak){peak=prev.distanceTo(camera.position);at=a.z}
          if (!Number.isFinite(peak)) throw Error('Invalid lower camera');
        }
        prev.copy(camera.position);
      }
      throw Error('Blocked at '+p.pos.toArray()+' walking to '+[x,z]);
    }
    walk(94.55,313.66);
    if(Math.abs(p.pos.y+15.216)>.02)throw Error('Wrong landing');
    for(const [id,x,edge] of [['B03',92.5,85.1],['B02',74.5,66.05],['B01',57.5,51.08]]) {
      walk(x,313.66);walk(x,309.86);
      if(!world.lower.area(p.pos)?.name.startsWith(id))throw Error('Room name '+id);
      walk(x,296.69);walk(x+4,296.69);walk(x+4,295.16);
      walk(edge,295.16);walk(edge,309.84);walk(x,309.84);
      walk(x,313.66);
    }
    for(const [id,x,z,h] of [['B04',57.5,327.04,-.4],['B05',74,327.89,-1.28],['B06',87.85,327.46,0]]) {
      walk(x,313.66);walk(x,317.43);
      if(!world.lower.area(p.pos)?.name.startsWith(id))throw Error('Room name '+id);
      walk(x,z);
      if(Math.abs(p.pos.y+15.216-h)>.02)throw Error('Incorrect floor at '+id);
      walk(x,313.66);
    }
    walk(94.55,313.66);walk(94.55,336.9);
    if(Math.abs(p.pos.y+8.196)>.02)throw Error('Wrong floor on return');
    input.keys.delete('KeyW');
    console.log('Lower stair peak',peak);
    for(const name of ['Cox Lower Level','B01','B02','B03','B04','B05','B06']){
      const destination=places.search(name)[0];
      p.teleport(...destination.entry.arrival);
      if(!world.lower.area(p.pos)?.name.startsWith(name))throw Error('Map travel '+name);
    }
    for(const name of ['Cox Global Study Room','Cox Lounge','Cox Boardroom','Cox Event Hall']) {
      const destination=places.search(name)[0];
      p.teleport(...destination.entry.arrival);
      if(places.fincherArea(p.pos)?.name!==name)throw Error('Fincher map travel '+name);
      const cam=p.pos.clone();
      cam.y+=1.64;
      world.cox.commons.update(p.pos,cam,0,sky);
      if(!world.cox.commons.room.visible)throw Error('Room hidden on arrival at '+name);
      if(destination.entry.fincher==='upper' && world.root.visible)throw Error('Campus rendered behind '+name);
    }
    p.teleport(78,351,1.57);
    world.cox.commons.update(p.pos,p.pos,0,sky);
    if(!world.root.visible)throw Error('Outdoor campus missing after exit');
    return [peak,at];
  });
  console.log('Peak lower camera step',peak);
  assert(peak[0]<.26,'Lower stair camera jump near z='+peak[1]);
  console.log('Cox underground level, classrooms, front and side aisles and return stairs passed.');

  // Reproduce the forward drift after releasing R2 over the low obstacle
  // by the Main Quad fountain. Check both slow and fast simulation rates.
  await page.evaluate(()=>{
    const {world,player,input,camera}=window.__smu;
    const h=player.heli;
    for (const fps of [20,30,60]) for (const [start,height,drift] of [[143.69,1.71,13],[138.644,2.228,5.8],[137.228,.32,0]]) {
      player.teleport(-16,150,Math.PI);
      player.boardHeli();
      h.pos.set(-16,height,start);
      h.vel.set(0,4,-drift);
      h.rotor=1;
      h.tryExit(player);
      for(let i=0; i<8*fps && h.flying; i++) {
        player.update(1/fps,input,camera);
        input.endFrame();
      }
      const {x,y,z}=h.pos;
      if (h.flying || world.solidAt(x,y+.05,z) || h.altitude()>.15)
        throw Error('Landing blocked at '+[fps,start,x,y,z]);
    }
  });
  console.log('Helicopter clears low obstacles when landing at 20, 30 and 60 Hz.');
  assert.deepEqual(errors, []);
  console.log('Coffee Run completed, score saved, restart and cancellation passed.');
} finally {
  await browser?.close();
  await server.close();
}
