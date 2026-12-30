import { interiors } from './interiors/campusInteriors.js';
import {rooms, southRooms, center, floorY} from './classrooms.js';
import { displayName, subtitleFor } from './world.js';

/** Searchable list of every named place: campus landmarks, buildings, areas and streets. */
export class Places {
  constructor(world) {
    this.world = world;
    const byName = new Map();
    const centroid = (pts) => {
      let a = 0, cx = 0, cz = 0;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const f = pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
        a += f; cx += (pts[j][0] + pts[i][0]) * f; cz += (pts[j][1] + pts[i][1]) * f;
      }
      if (Math.abs(a) < 1e-6) return [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
      return [cx / (3 * a), cz / (3 * a)];
    };
    for (const n of world.named) {
      const name = displayName(n.name);
      if (!name || /^SMU Service House$/.test(name)) continue;
      const [x, z] = n.cx != null ? [n.cx, n.cz] : centroid(n.pts);
      const size = Math.max(n.maxx - n.minx, n.maxz - n.minz);
      const campus = world.inCampus(x, z);
      const kind = n.zone ? 'landmark' : n.area ? 'area' : 'building';
      const prev = byName.get(name);
      if (prev && prev.size >= size) continue;
      byName.set(name, { name, sub: n.sub || subtitleFor(n.name) || subtitleFor(name), x, z, size, campus, kind, entry: n });
    }
    // streets: one entry per name, at the middle of its longest stretch
    const roads = new Map();
    for (const r of world.roadsNamed) {
      let len = 0;
      for (let i = 1; i < r.pts.length; i++) len += Math.hypot(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1]);
      const prev = roads.get(r.name);
      if (!prev || len > prev.len) roads.set(r.name, { r, len });
    }
    for (const [name, { r, len }] of roads) {
      if (byName.has(name)) continue;
      let acc = 0, x = r.pts[0][0], z = r.pts[0][1];
      for (let i = 1; i < r.pts.length; i++) {
        const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i];
        const l = Math.hypot(bx - ax, bz - az);
        if (acc + l >= len / 2) { const t = (len / 2 - acc) / (l || 1); x = ax + (bx - ax) * t; z = az + (bz - az) * t; break; }
        acc += l;
      }
      byName.set(name, { name, sub: subtitleFor(name) || 'Street', x, z, size: len, campus: world.inCampus(x, z), kind: 'road', road: true });
    }
    if(world.lower) {
      const add=(name,x,z,yaw,sub)=>byName.set(name,{name,x,z,size:14,sub,kind:'landmark',campus:true,entry:{lower:true,arrival:[x,z,yaw,floorY]}});
      add('Cox Lower Level',94.55,313.86,-Math.PI/2,'Underground · Classrooms B01 to B06');
      for(const r of southRooms) add(r.id+' · '+r.name,center(r),317.43,0,'Cox · Lower level · '+r.topic);
      for(const r of rooms) add(r.id+' · '+r.name,center(r),309.93,Math.PI,'Cox · Lower level classroom · '+r.topic);
    }
    for (const s of world.shops?.shops || []) {
      if (!s.name) continue;
      if(s.name==='Bank of Texas') byName.delete('Bank Of Texas');
      const sub=[s.number || '',s.street].join(' ').trim();
      byName.set(s.name,{name:s.name,x:s.x,z:s.z,size:s.width,kind:'building',campus:false,sub,entry:{arrival:s.arrival}});
    }
    if (world.shops) byName.set('Snider Plaza',{name:'Snider Plaza',sub:'University Park · Shops and dining',
      x:-309.1,z:-153.7,size:85,kind:'landmark',campus:false,entry:{arrival:[-305.53,-153.7,-Math.PI/2]}});
    this.fincher={};
    if(world.cox?.commons) {
      for(const [key,name,x,z,yaw] of [
        ['event','Cox Event Hall',104.66,372.98,0],
        ['lounge','Cox Lounge',104.66,328.74,Math.PI],
        ['board','Cox Boardroom',96.61,328.49,Math.PI],
        ['commons','Arnold Commons',89.8,351,Math.PI/2],
        ['study','Cox Global Study Room',94.55,335.07,Math.PI/2]
      ]) {
        const upstairs=key!=='study' && key!=='commons';
        const room={name,x,z,size:9,kind:'landmark',campus:true,major:true,
          sub:upstairs?'Fincher · Overlook level':'Fincher · Commons level',
          entry:{fincher:upstairs?'upper':key,arrival:[x,z,yaw,upstairs?-3.83:-8.196]}};
        byName.set(name,room);
        this.fincher[key]=room;
      }
    }
    for (const site of interiors) {
      const { name, room, door, cx:x, cz:z } = site;
      const base = byName.get(name) ?? { name, x, z, kind:'building', campus:true, size:20 };
      const entry = { arrival:door, site };
      byName.set(name, { ...base, sub:'Enter · '+site.lobby, entry });
      const label = name+' · '+room;
      byName.set(label, { ...base, name:label, sub:'Enter room', entry:{...entry, direct:true} });
    }
    this.list = [...byName.values()];
  }

  fincherArea(p) {
    if (!this.world.cox?.commons.inside(p)) return;
    if (p.y>-4.6 && p.z>371.94) return this.fincher.event;
    if (p.y>-4.6 && p.z<330.06) return p.x>98.62?this.fincher.lounge:this.fincher.board;
    if (p.y<-5.1 && p.z<336.2 && p.z>330.47) return this.fincher.study;
  }

  /** Best matches for a typed query, campus places first. */
  search(q, limit = 8) {
    const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
    const nq = norm(q);
    if (!nq) return [];
    const words = nq.split(' ');
    const scored = [];
    for (const p of this.list) {
      const hay = p._n ??= norm(p.name + ' ' + (p.sub || ''));
      const name = p._nn ??= norm(p.name);
      if (!words.every((w) => hay.includes(w))) continue;
      let s = 0;
      if (nq==='cox' && p.name==='David B. Miller Business Quadrangle') s+=90;
      if (name === nq) s += 100;
      else if (name.startsWith(nq)) s += 60;
      else if (name.split(' ').some((w) => w.startsWith(words[0]))) s += 30;
      if (p.campus) s += 25;
      if (p.kind === 'landmark') s += 12;
      if (p.road) s -= 8;
      scored.push([s - name.length * 0.1, p]);
    }
    return scored.sort((a, b) => b[0] - a[0]).slice(0, limit).map((e) => e[1]);
  }

  /** The nearest open ground to (x, z) where the player can stand: outside buildings and props. */
  freeSpot(x, z) {
    const W = this.world;
    // open ground with room around it (so you don't land wedged into a corner)
    const open = (px, pz, room) => {
      const g = W.groundHeight(px, pz);
      if (W.solidAt(px, g + 0.5, pz) || W.solidAt(px, g + 1.4, pz)) return false;
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; if (W.solidAt(px + Math.sin(a) * room, g + 1, pz + Math.cos(a) * room)) return false; }
      return true;
    };
    for (const room of [3, 0.7]) {
      if (open(x, z, room)) return [x, z];
      for (let r = 2; r < 160; r += 2) {
        const n = Math.max(8, Math.round(r * 1.6));
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          let px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r;
          if (!open(px, pz, room)) continue;
          // step a little further out so the camera behind you can see the place
          for (let k = 0; k < 4 && open(px + Math.sin(a) * 2, pz + Math.cos(a) * 2, room); k++) { px += Math.sin(a) * 2; pz += Math.cos(a) * 2; }
          return [px, pz];
        }
      }
    }
    return [x, z];
  }
}
