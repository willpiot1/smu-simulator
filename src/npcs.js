import { X as hallX, Z as hallZ, level as balcony, ground as studyLevel, tables as hallTables } from './rotundaPlan.js';
import { floorY } from './classrooms.js';
import * as THREE from 'three';
import { disposePerson } from './people.js';
import { makePerson, animatePerson, randomLook, cheer } from './characters.js';
import { coxWalk, terraceWalk, crowWalk } from './cox.js';
import { recCircuits, front } from './forecourt.js';
import { rng } from './world.js';

const NAMES = ['Tripp', 'Mary Kate', 'Hayes', 'Sloane', 'Beau', 'Kennedy', 'Grayson', 'Caroline', 'Brooks', 'Avery', 'Walker', 'Ellie', 'Cole',
  'Margaret', 'Sutton', 'Reagan', 'Jackson', 'Blair', 'Preston', 'Collins', 'Davis', 'Lila', 'Harrison', 'Campbell', 'Luke', 'Anna Grace', 'Crockett',
  'Emerson', 'Ford', 'Parker', 'Mason', 'Riley', 'Hudson', 'Lauren', 'Shelby', 'Bennett', 'Cooper', 'Catherine', 'Wyatt', 'Madison', 'Jake',
  'Priya', 'Diego', 'Mei', 'Omar', 'Sofia', 'Andre', 'Hannah', 'Marcus', 'Isabella', 'Ethan', 'Zoe', 'Mateo', 'Nia', 'Sam', 'Lucas', 'Ava', 'Ben', 'Chloe', 'Leo'];

export const LINES = [
  'Pony up!',
  'You going Boulevarding Saturday?',
  'Parking in Moody garage cost me my soul.',
  'Fondren third floor. Silent. Sacred.',
  'Has anyone seen Peruna? He was just here.',
  'It’s 94 degrees in October. Classic Dallas.',
  'Whataburger run after this?',
  'I have a 9am in Dallas Hall and I’m still in bed. Spiritually.',
  'Meet me at the flagpole.',
  'Mockingbird Station after class?',
  'The Bush Center has free AC. Just saying.',
  'Snider Plaza froyo, who’s in?',
  'The Hilltop is technically a hill. Technically.',
  'Mustang Band is practicing again. Love that for us.',
  'Saw a cowboy hat in my Calc lecture today.',
  'The skyline from up here at sunset? Unreal.',
  'Traffic on Central is a personality trait.',
  'Is that a golf cart or a parking ticket coming?',
  'My Cox class has a group project. Pray for me.',
  'Hughes-Trigg for lunch?',
  'Did you see the stadium lights last night?',
  'Peruna has better hair than me.',
  'Rush week has me exhausted.',
  'Wait, is Perkins Chapel booked through 2031?',
  'University Park is not Dallas. Don’t tell them.',
];
export const REPLIES = ['Totally.', 'Pony up!', 'Ha, same.', 'Wait, are you in my Econ section?', 'Love that for you.', 'Say less.', 'Facts.',
  'Ok but have you tried the Fondren basement?', 'See you on the Boulevard!', 'Bless your heart.', 'Y’all are wild.', 'Big if true.', 'Mood.', 'Go Mustangs!'];

export class NPCs {
  constructor(scene, world, count = 70, benches = []) {
    this.scene = scene;
    this.world = world;
    this.list = [];
    const R = rng(42);
    const names = NAMES.slice().sort(() => R() - 0.5);
    for (let i = 0; i < count; i++) {
      const look = randomLook(R);
      const model = makePerson(look, true);
      model.userData.look = look; scene.add(model);
      // most students hang around the heart of campus (Dallas Hall to the stadium)
      const node = i >= count-10 ? world.randomNode(R, [-17, 83], [0, 60]) : R() < 0.65 ? world.randomNode(R, [40, 380], [0, 420]) : world.randomNode(R);
      const [x, z] = world.graph.nodes[node];
      const npc = {
        id: i, name: names[i % names.length] + (i >= names.length ? ` ${String.fromCharCode(65 + (i * 7) % 26)}.` : ''),
        model, pos: new THREE.Vector3(x, world.groundHeight(x, z), z), from: node, to: node, yaw: R() * 6.28,
        speed: 1.1 + R() * 0.6, pause: R() * 3, mode: 'walk', curSpeed: 0, side: (R() - 0.5) * 1.2,
        bubble: null, bubbleT: 0, cool: 5 + R() * 20,
      };
      this.pickNext(npc, R);
      this.list.push(npc);
    }
    this.settle(R, benches);
    this.R = R;
    const lite=this.list.length<40;
    if (world.dedman) this.assignWalkers(recCircuits(),lite?[3,0,2]:[8,7,10],[1.35,1.44,1.58],'rec');
    if (world.cox) this.assignWalkers([coxWalk,terraceWalk,crowWalk],lite?[1,1,1]:[9,5,5],[1.33,1.48,1.46],'cox');
    if (world.cox) this.populateCommons(lite);
    if (world.shops) {
      // Keep a continuous passing lane between the displays and cafe tables.
      // Reuse roaming students so this costs no additional rigs on phones.
      const circuit=(x,z,to)=>[[x,z],[x,to],[x+.39,to+.45],[x+.69,to],[x+.69,z],[x+.32,z-.45]];
      const routes=[circuit(-305.53,-212,-150),circuit(-211.65,-202,-181),
        circuit(-277.68,-388,-354),circuit(-208.95,-225,-211),
        circuit(-211.64,-296,-289),circuit(-308.75,-322,-261),
        circuit(-240.33,105,121)];
      this.assignWalkers(routes,lite?[2,1,1,1,1,0,0]:[5,3,3,1,2,4,2],
        [1.27,1.36,1.42,1.21,1.39,1.49,1.28],'shops');
    }
  }

  populateHall() {
    this.hallReady=true;
    const R=rng(1915), lite=this.list.filter(n=>!n.extra).length<40;
    const student=(x,z,yaw,mode,pose)=>{
      const look={...randomLook(R),hat:'none',backpack:mode==='cox',studying:pose==='study'};
      const n=this.add({x:x+hallX,z:z+hallZ,yaw,mode,look});
      n.commons=n.dallas=true;
      n.pose=pose;
      return n;
    };
    for(const i of lite ? [2,5,7,12] : [0,2,3,5,7,8,9,11,12,14]) {
      const [x,z]=hallTables[i];
      if(x<0) student(x-.861,z-.73,0,'idle','study');
      else student(x-.58,z,Math.PI/2,'idle','study');
    }
    for(const [x,z] of lite?[[.96,-2.69],[-.96,-.85]]:[[.96,-2.69],[-.96,-.85],[.96,1.77],[-.96,3.61]]){
      const n=student(x,z,-Math.sign(x)*Math.PI/2,'idle','study');
      n.studyHall=true;
      n.pos.y+=studyLevel;
    }
    // An open path around the seal keeps the ceremonial centre clear.
    const lane=[[-20,-.56],[-7,-.56],[-4.26,-.64],[-2.31,-1.27],[0,-1.79],[2.31,-1.27],
      [4.26,-.64],[7,-.56],[22,-.56],[22.54,0],[22,.56],[7,.56],[4.26,.64],[2.31,1.27],
      [0,1.79],[-2.31,1.27],[-4.26,.64],[-7,.56],[-20,.56],[-20.56,0]];
    const route=lane.map(([x,z])=>[x+hallX,z+hallZ]);
    for(const k of lite?[2,11]:[0,3,7,10,15,18]){
      const [x,z]=lane[k], [a,b]=lane[k+1];
      const n=student(x,z,Math.atan2(a-x,b-z),'cox');
      n.route=route; n.corner=k+1; n.speed=1.09;
    }
    for(const s of [-1,1]){
      const n=student(s*4.13,-6.54,-s*.7,'idle','talk');
      n.pos.y+=balcony;
      if(!lite) student(s*4.94,-6.28,s*1.27,'idle','talk').pos.y+=balcony;
    }
  }

  populateCommons(lite) {
    const R=rng(1977);
    const student=(x,z,yaw,mode='idle',style)=>{
      const look={...randomLook(R),backpack:mode!=='idle',studying:mode==='idle',hat:'none'};
      if ((this.list.length%4)===1) look.shirt='#2f6b4a';
      if ((this.list.length%6)===3) look.shirt='#e3d8c0';
      if(style)Object.assign(look,style);
      const n=this.add({x,z:z+351,yaw,mode,look,name:NAMES[this.list.length%NAMES.length]});
      n.commons=true;
      return n;
    };
    const shirts=['#405281','#b68d70','#ece9e3','#393943','#891e35','#225451','#759abc','#292c38','#c8102e','#e2d2b2','#6c7488'];
    for(const [i,[x,z,y,yaw,pose]] of this.world.cox.commons.seats.entries()) {
      if(lite&&i%3) continue;
      const n=student(x,z,yaw,'idle',{shirt:shirts[(i*7+Math.floor(x))%shirts.length]});
      n.pos.y=-8.23+y; n.pose=pose;
    }
    // Keep the two directions on opposite sides of the main stair.
    const stair=[[92.46,.64],[105.93,.64],[106.52,.28],[106.52,-.29],[105.93,-.64],
      [92.46,-.64],[91.92,-.29],[91.92,.28]].map(([x,z])=>[x,z+351]);
    for(const [x,s] of lite?[[99,1]]:[[101.87,1],[99.84,-1]]) {
      const n=student(x,s*.64,s*Math.PI/2,'cox');
      n.route=stair; n.corner=s===1?1:5; n.speed=1.12;
    }
    const route=[[89.76,-11],[89.91,-2],[89.89,7],[89.93,13.51],[94.5,13.77],
      [98.02,13.46],[98.02,5.39],[97.19,4.47],[96.26,3.02],[94.95,1.74],
      [94.84,-2.08],[96.37,-3.16],[97.8,-4.98],[98.02,-13.38],[95.3,-13.65],[90.13,-13.35]]
      .map(([x,z])=>[x,z+351]);
    for(const k of lite?[0,8]:[0,2,4,7,11,13]){
      const [x,z]=route[k], [a,b]=route[k+1];
      const n=student(x,z-351,Math.atan2(a-x,b-z),'cox');
      n.route=route; n.corner=k+1; n.speed=1.29;
    }
    const barista=student(94.83,19.19,Math.PI+.24);
    barista.pose='talk';
    for (const [i,seat] of this.world.lower.seats.entries()) {
      if(lite && seat.pose==='study' && i%3)continue;
      const palette=['#75464d','#254760','#938f85','#f3e9d4','#5d6156','#273346','#a8c2ca','#223953','#765432','#735986','#231f23','#d83541','#aba2a0'];
      const style=seat.pose==='talk'?{shirt:'#3f5264',pants:'#27232a',hairStyle:'short'}:
        {shirt:palette[(i*7+Math.floor(i/4))%palette.length],hat:i%13===7?'cap':'none'};
      const n=student(seat.x,seat.z-351,seat.yaw,'idle',style);
      n.pos.y=floorY+seat.y;
      n.pose=seat.pose;
      n.lowerRoom=seat.room;
      n.model.userData.teaching=seat.pose==='talk';
      n.model.visible=false;
      n.lines=seat.pose==='talk'?['Let’s look at the next case.','What would you recommend?']:['I’ll share my notes after class.'];
    }
    barista.lines=['The cold brew is ready.', 'There are more seats up on the overlook.'];
  }

  /** Redistribute existing walkers. A small mobile crowd uses fewer lanes. */
  assignWalkers(routes,count,speeds,mode) {
    const available=this.list.filter(n=>n.mode==='walk');
    for (const [i,route] of routes.entries()) {
      const lengths=route.map(([x,z],j)=>{
        const [a,b]=route[(j+1)%route.length];
        return Math.hypot(x-a,z-b);
      });
      const total=lengths.reduce((a,b)=>a+b,0);
      for(let j=0;j<count[i] && available.length;j++) {
        const n=available.shift();
        let distance=total*(j+.18+this.R()*.45)/count[i], k=0;
        while (distance>lengths[k]) distance-=lengths[k++];
        const [x,z]=route[k], next=(k+1)%route.length, [a,b]=route[next];
        const s=distance/lengths[k], px=x+(a-x)*s, pz=z+(b-z)*s;
        n.pos.set(px,this.world.groundHeight(px,pz),pz);
        n.yaw=Math.atan2(a-x,b-z);
        n.route=route; n.corner=next; n.mode=mode;
        // Shared pace within each lane avoids faster walkers overtaking
        // in the narrow stair runs. Tag releases them to the campus graph.
        n.speed=speeds[i];
      }
    }
  }

  followCircuit(n,dt) {
    const [x,z]=n.route[n.corner];
    const left=this.steer(n,x,z,n.speed,dt);
    if (left<.16) n.corner=(n.corner+1)%n.route.length;
  }

  /** Not everyone is on the move: friends stop to talk beside the walks, share benches, or sit out on the lawn. */
  settle(R, benches) {
    const W = this.world, free = this.list.slice(0, Math.round(this.list.length * 0.46)), core = benches.filter(([x, z]) => x > -90 && x < 60 && z > 30 && z < 330);
    const ring = (kind, x, z, k, rad) => {
      const a0 = R() * 6.28;
      for (let i = 0; i < k && free.length; i++) { const a = a0 + (i / k) * 6.283 + (R() - 0.5) * 0.45, r = rad * (0.9 + R() * 0.25), px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r; this.place(free.pop(), kind, px, pz, a + Math.PI + (R() - 0.5) * 0.5); }
    };
    // Lunch on the quad, classmates meeting outside Dallas Hall and a study
    // group by the colonnade. Keep the main path down the axis open.
    for (const [pose,x,z,k,r] of [['lawn',-20,155,3,1.18],['talk',-13,93,2,.72],
        ['lawn',-30,82,3,1.02],['talk',-20,53,3,.8],['talk',-10,49,2,.7]]) {
      const y = W.groundHeight(x,z);
      if (!W.solidAt(x,y+.6,z)) ring(pose,x,z,k,r);
    }
    if (W.dedman) {
      ring('talk', 309.65, 681, 2, .77);
      ring('talk', 326.2, 679.5, 2, .73);
      ring('talk', ...front(-1.92,2.26), 3, .61);
      ring('talk', ...front(2.04,2.32), 2, .55);
      ring('talk', ...front(-3.4,11.54), 3, .69);
      ring('talk', ...front(1.05,10.75), 3, .74);
      ring('talk', ...front(-22.5,26.12), 2, .64);
      ring('talk', ...front(7.24,19.89), 2, .66);
    }
    if (W.cox && free.length>=6) {
      // A small study group and classmates under the arcades leave the
      // sightline from the inscription to Fincher open.
      this.place(free.pop(),'sit',28.37,351+8.28,-Math.PI/2);
      this.place(free.pop(),'sit',78.10,351-8.17,-Math.PI/2);
      ring('talk',43.25,351-14.14,2,.59);
      ring('talk',53.8,351+16.54,2,.63);
    }
    let turn = 0;
    for (let tries = 0; tries < 160 && free.length; tries++) {
      const what = turn % 5;
      if (what === 1 || what === 3) {
        if (!core.length) { turn++; continue; }
        const [x, z, a] = core.splice(Math.floor(R() * core.length), 1)[0], two = R() < 0.6;
        for (const u of two ? [-0.40, 0.44] : [(R() - 0.5) * 0.9]) if (free.length) this.place(free.pop(), 'sit', x + Math.sin(a) * u, z + Math.cos(a) * u, a + Math.PI / 2 - (two ? Math.sign(u) * 0.22 : 0));
        turn++; continue;
      }
      const [nx, nz] = W.graph.nodes[W.randomNode(R, [40, 330], [0, 420])], a = R() * 6.28, off = what === 4 ? 7 + R() * 5 : 2.2 + R() * 1.6, x = nx + Math.sin(a) * off, z = nz + Math.cos(a) * off;
      const y = W.groundHeight(x, z); if (W.onRoad(x, z, 1.4) || W.solidAt(x, y + 0.6, z) || W.solidAt(x + 1.2, y + 0.6, z) || W.solidAt(x - 1.2, y + 0.6, z) || Math.abs(W.groundHeight(x + 1, z) - y) > 0.12) continue;
      if (what === 4) ring('lawn', x, z, 2 + Math.floor(R() * 2.4), 0.95); else ring('talk', x, z, R() < 0.55 ? 2 : 3, 0.56);
      turn++;
    }
  }
  place(n, pose, x, z, yaw) {
    n.mode = n.homeMode = 'idle'; n.pose = pose; n.yaw = yaw; n.pos.set(x, this.world.groundHeight(x, z), z); n.home = n.pos.clone();
    const look = n.model.userData.look;
    if (pose !== 'talk' && look.backpack) { this.scene.remove(n.model); disposePerson(n.model); n.model = makePerson({ ...look, backpack: false }, true); this.scene.add(n.model); } // nobody leans back on a rucksack
    n.model.position.copy(n.pos); n.model.rotation.y = yaw;
  }

  pickNext(n, R = Math.random) {
    const adj = this.world.graph.adj[n.to].filter((j) => this.world.graph.ok[j]);
    let next = adj.length ? adj[Math.floor(R() * adj.length)] : n.to;
    if (adj.length > 1 && next === n.from) next = adj[Math.floor(R() * adj.length)];
    n.from = n.to; n.to = next;
  }

  nearest(pos, maxD) {
    let best = null, bd = maxD;
    for (const n of this.list) {
      if (n.commons || n.mode === 'hidden' || n.mode === 'scripted') continue; // the marching band keeps marching
      const d = Math.hypot(n.pos.x - pos.x, n.pos.z - pos.z);
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  }

  /** Move n toward (tx, tz) at speed; returns distance remaining. */
  steer(n, tx, tz, speed, dt) {
    const dx = tx - n.pos.x, dz = tz - n.pos.z, d = Math.hypot(dx, dz);
    if (d < 1e-3) return 0;
    const step = Math.min(d, speed * dt);
    const ox = n.pos.x, oz = n.pos.z;
    n.pos.x += (dx / d) * step; n.pos.z += (dz / d) * step;
    this.world.collide(n.pos, 0.35);
    const gh = this.world.groundHeight(n.pos.x, n.pos.z, n.commons?n.pos.y:null);
    if (gh > n.pos.y + 0.6) { n.pos.x = ox; n.pos.z = oz; }
    n.pos.y = gh;
    const want = Math.atan2(dx, dz);
    let a = want - n.yaw; a = Math.atan2(Math.sin(a), Math.cos(a));
    n.yaw += a * Math.min(1, dt * 8);
    n.curSpeed = Math.hypot(n.pos.x - ox, n.pos.z - oz) / Math.max(dt, 1e-4);
    return d - step;
  }

  // Fade passers-by only where they cross the line between the camera
  // and the player. Someone in front of the player remains fully visible.
  clearSight(camera, player) {
    const p = player.pos, dx = p.x-camera.x, dz = p.z-camera.z;
    const len2 = dx*dx+dz*dz;
    for (const n of this.list) {
      if (!n.model.visible) continue;
      const mat = n.model.userData.mesh.material;
      const opacity = mat.userData.u.uVisibility;
      opacity.value = 1;
      if (player.flying || len2 < .1) continue;
      const x = n.pos.x-camera.x, z = n.pos.z-camera.z;
      const t = (x*dx+z*dz)/len2;
      // Fade out before the camera cuts through a passing student.
      if (camera.y-n.pos.y>-.15 && camera.y-n.pos.y<2.15)
        opacity.value=THREE.MathUtils.smoothstep(x*x+z*z,.23,.96);
      if (t < 0 || t >= 1) continue;
      const h = camera.y+(p.y+1-camera.y)*t-n.pos.y;
      if (h > 2.25 || h < -.3) continue;
      const dist = Math.hypot(x-t*dx,z-t*dz);
      const overlap = 1-THREE.MathUtils.smoothstep(dist,.31,.74);
      opacity.value *= 1-overlap*(1-THREE.MathUtils.smoothstep(t,.79,1))*(1-THREE.MathUtils.smoothstep(h,1.75,2.25));
    }
  }

  update(dt, playerPos, t, game) {
    // A handful of students can occupy desks throughout the eight levels.
    // Use the actual chair transforms so edits cannot displace their poses.
    const east=this.world.eastRooms;
    if(east?.active){
      if(!this.readers){
        const R=rng(1948);
        this.readers=Array.from({length:6},()=>{
          const n=this.add({x:0,z:0,look:{...randomLook(R),hat:'none',backpack:false,studying:true}});
          n.commons=n.reader=true;
          return n;
        });
      }
      const seats=east.seats;
      for(let j=0;j<this.readers.length;j++){
        const n=this.readers[j],s=seats[j];
        n.model.visible=!!s&&Math.hypot(s.x-playerPos.x,s.z-playerPos.z)<20;
        if(!n.model.visible)continue;
        n.pos.set(s.x,s.y,s.z);
        n.model.position.copy(n.pos);
        n.model.rotation.y=n.yaw=s.yaw;
        n.model.userData.pose=s.pose;
        animatePerson(n.model,0,dt);
      }
    }
    const inHall=this.world.rotunda?.active;
    const downstairs=inHall && this.world.rotunda.hidesUpperFloors(playerPos);
    if(inHall && !this.hallReady) this.populateHall();
    for (const n of this.list) {
      if(n.reader){if(!east?.active)n.model.visible=false;continue;}
      if(east?.active){n.model.visible=false;n.bubbleT=0;continue;}
      if(n.dallas && (!inHall || (!n.studyHall && downstairs) || (n.studyHall && playerPos.y>-.1))) { n.model.visible=false; n.bubbleT=0; continue; }
      const dp = Math.hypot(n.pos.x - playerPos.x, n.pos.z - playerPos.z);
      if(!n.lowerRoom && !this.world.root.visible && (playerPos.y < -11 || !n.commons)) {
        n.model.visible=false;n.bubbleT=0;continue;
      }
      if(n.lowerRoom) {
        const r=n.lowerRoom;
        if(!this.world.lower.contains(playerPos.x,playerPos.y,playerPos.z) ||
          (playerPos.z<309.6 && (playerPos.x<r.left||playerPos.x>r.right)) ||
          (playerPos.z>=309.6 && Math.abs(playerPos.x-(r.left+r.right)*.5)>11)){
          n.model.visible=false; n.bubbleT=0; continue;
        }
      }
      const far = dp > (n.commons?56:220);
      if(n.commons&&far){ n.model.visible=false; continue; }
      if (n.mode === 'hidden') { n.model.visible = false; continue; }
      n.model.visible = !far;
      if (game && game.controls(n)) {
        // the active mini-game moves this NPC
      } else if (n.mode === 'rec' || n.mode === 'cox' || n.mode === 'shops') {
        this.followCircuit(n,dt);
      } else if (n.mode === 'idle' || n.mode === 'scripted') {
        // event extras: tailgaters / carolers stand around, the band is moved by its event
        if (n.mode === 'idle') n.curSpeed = 0;
        if (n.home && n.pos.distanceToSquared(n.home) > 1) { // ran off during a game of tag: rejoin the walkers
          let b = 0, bd = 1e9; this.world.graph.nodes.forEach(([x, z], i) => { const d = (x - n.pos.x) ** 2 + (z - n.pos.z) ** 2; if (d < bd && this.world.graph.ok[i]) { bd = d; b = i; } });
          n.mode = n.homeMode = 'walk'; n.home = n.pose = null; n.from = n.to = b;
        }
      } else if (n.mode === 'walk') {
        if (n.route) {
          // A game of tag can end well off the stairs. Rejoin the nearest
          // accessible campus walk instead of crossing buildings to spawn.
          let best=Infinity;
          this.world.graph.nodes.forEach(([x,z],i)=>{
            const d=(x-n.pos.x)**2+(z-n.pos.z)**2;
            if (this.world.graph.ok[i] && d<best) { best=d; n.from=n.to=i; }
          });
          n.route=null;
          n.pause=0;
        }
        if (n.pause > 0) { n.pause -= dt; n.curSpeed = 0; }
        else {
          const [tx, tz] = this.world.graph.nodes[n.to];
          const [fx, fz] = this.world.graph.nodes[n.from];
          // walk slightly to one side of the path so people pass each other
          const ex = tx - fx, ez = tz - fz, el = Math.hypot(ex, ez) || 1;
          const left = this.steer(n, tx - (ez / el) * n.side, tz + (ex / el) * n.side, n.speed, dt);
          // Reroute around a blocked path instead of walking in place at a tree.
          n.blocked = n.curSpeed < .1 ? (n.blocked || 0) + dt : 0;
          if (n.blocked > 1.25) {
            [n.from, n.to] = [n.to, n.from];
            n.side *= -.8;
            n.blocked = 0;
          } else if (left < 0.4) {
            this.pickNext(n);
            if (Math.random() < 0.04) n.pause = 2 + Math.random() * 5;
          }
        }
      }
      if (far) continue;
      n.model.position.copy(n.pos);
      n.model.rotation.y = n.yaw;
      const u = n.model.userData; if (n.pose !== undefined) { const still = n.mode === 'idle' && n.pose; u.pose = still && still !== 'talk' ? still : 'walk'; u.talk = still === 'talk'; }
      if (n.cheer > 0) { n.cheer -= dt; animatePerson(n.model, 0, dt); cheer(n.model, t); }
      else animatePerson(n.model, n.curSpeed, dt, false, dp < 18 ? this.world : null);

      // idle chatter near the player
      n.cool -= dt;
      if (n.cool < 0 && dp < 16 && !game?.busy) {
        const lines = n.lines || LINES;
        if (Math.random() < (n.lines ? 0.6 : 0.35)) this.say(n, lines[Math.floor(Math.random() * lines.length)]);
        n.cool = 18 + Math.random() * 30;
      }
      if (n.bubbleT > 0) n.bubbleT -= dt;
    }
  }

  say(n, text, secs = 4.5) { n.bubble = text; n.bubbleT = secs; }

  /** Add an event extra (tailgater, band member, caroler). mode: 'idle' stands still, 'scripted' is moved by the caller. */
  add({ look, x, z, yaw = 0, mode = 'idle', name, lines }) {
    const model = makePerson(look || randomLook(), true);
    this.scene.add(model);
    const n = {
      id: 1000 + this.list.length, name: name || NAMES[this.list.length % NAMES.length], model, lines,
      pos: new THREE.Vector3(x, this.world.groundHeight(x, z), z), from: 0, to: 0, yaw,
      speed: 1.2, pause: 0, mode, homeMode: mode, curSpeed: 0, side: 0, bubble: null, bubbleT: 0, cool: 4 + Math.random() * 25, extra: true,
    };
    n.model.position.copy(n.pos); n.model.rotation.y = yaw;
    this.list.push(n);
    return n;
  }
  /** Show or hide a set of event extras. */
  setActive(list, on) { for (const n of list) { if (on && n.mode === 'hidden') n.mode = n.homeMode; else if (!on) { n.mode = 'hidden'; n.bubbleT = 0; } } }
}
