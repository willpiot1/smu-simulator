import { toPts } from './world.js';

// Record paths while the decoded survey is available. The full-screen
// controller and its canvases can wait until the first map request.
export class MapPaths {
  constructor(world) {
    const d = world.data;
    const poly = (path, pts) => { pts.forEach(([x, z], i) => (i ? path.lineTo(x, z) : path.moveTo(x, z))); path.closePath(); };
    this.pCampus = null;
    if (world.campus) { this.pCampus = new Path2D(); poly(this.pCampus, world.campus); }
    this.pAreas = {};
    for (const a of d.areas) {
      if (!['grass','pitch','parking','plaza','stadium','water'].includes(a.t)) continue;
      poly((this.pAreas[a.t] ||= new Path2D()), toPts(a.p));
    }
    // roads grouped by type and width so each group is one stroke
    this.pRoads = new Map();
    for (const r of d.roads) {
      if (r.t !== 'road' && r.t !== 'foot') continue;
      const key = `${r.t}|${Math.round(r.w * 2) / 2}`;
      let e = this.pRoads.get(key);
      if (!e) this.pRoads.set(key, (e = { t: r.t, w: Math.round(r.w * 2) / 2, path: new Path2D() }));
      toPts(r.p).forEach(([x, z], i) => (i ? e.path.lineTo(x, z) : e.path.moveTo(x, z)));
    }
    this.roadGroups = [...this.pRoads.values()];
    this.pBld = new Path2D(); this.pCampusBld = new Path2D();
    for (const bd of d.buildings) {
      if (bd.k === 'stadium') continue;
      const pts = toPts(bd.p);
      const campus = bd.k === 'campus' || (bd.n && world.inCampus(pts[0][0], pts[0][1]) && bd.k !== 'house');
      poly(campus ? this.pCampusBld : this.pBld, pts);
    }
  }
}
